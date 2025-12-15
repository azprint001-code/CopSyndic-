
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Download, Filter, Plus, Search, FileText, PieChart as PieIcon, CreditCard, 
  Receipt, Wallet, TrendingUp, TrendingDown, AlertCircle, Calendar, ChevronRight,
  BookOpen, Calculator, BarChart3, CheckSquare, Info, AlertTriangle, Lock, ShieldCheck,
  X, Check, Save, RefreshCw, Link as LinkIcon, Printer, Wrench, RefreshCcw, AlertOctagon,
  ArrowRight, FileSearch, Users as UsersIcon, Upload, Trash2, Link2, Unlink, CheckCircle
} from 'lucide-react';
import { 
  JOURNAL_ENTRIES, ACCOUNTING_PLAN, FISCAL_YEARS, 
  getUserBalance, USERS, PROVIDERS, BANK_TRANSACTIONS
} from '../services/mockData';
import { User, UserRole, AccountingClass, JournalEntry, JournalType, BalanceRow, AccountingEventType, FiscalYear, BankTransaction } from '../types';

interface AccountingProps {
  user: User;
}

// ==================================================================================
// 🔥 ACCOUNTING ENGINE (SINGLE SOURCE OF TRUTH)
// ==================================================================================

// Helper: Check if entry is balanced
const isEntryBalanced = (entry: JournalEntry) => {
  const debit = entry.lines.reduce((sum, line) => sum + line.debit, 0);
  const credit = entry.lines.reduce((sum, line) => sum + line.credit, 0);
  return Math.abs(debit - credit) < 0.01; // Float tolerance
};

// Helper: Get Validated entries for FY
const getEntriesForFiscalYear = (entries: JournalEntry[], fyId: string) => {
  return entries.filter(e => e.fiscalYearId === fyId);
};

// Helper: Compute KPIs from Journal Lines (Source of Truth)
const computeKPIs = (entries: JournalEntry[]) => {
  let treasury = 0;
  let receivables = 0;
  let payables = 0;
  let products = 0;
  let charges = 0;

  // Only consider VALIDATED entries for official stats
  const validEntries = entries.filter(e => e.status === 'VALIDATED');

  validEntries.forEach(e => {
    e.lines.forEach(l => {
      const code = l.accountId;
      const classNum = code.charAt(0);

      // Trésorerie (Class 5): Actif (Debit increases)
      if (classNum === '5') {
        treasury += (l.debit - l.credit);
      }
      // Créances Copropriétaires (342x): Actif (Debit increases)
      else if (code.startsWith('342')) {
        receivables += (l.debit - l.credit);
      }
      // Dettes Fournisseurs (441x): Passif (Credit increases)
      else if (code.startsWith('441')) {
        payables += (l.credit - l.debit); // Credit balance is positive debt
      }
      // Charges (Class 6): Debit increases
      else if (classNum === '6') {
        charges += (l.debit - l.credit);
      }
      // Produits (Class 7): Credit increases
      else if (classNum === '7') {
        products += (l.credit - l.debit);
      }
    });
  });

  return {
    treasury,
    receivables,
    payables: Math.max(0, payables), // Should be positive
    result: products - charges
  };
};

// Helper: Compute Recent Entries
const computeRecentValidatedEntries = (entries: JournalEntry[]) => {
  return entries
    .filter(e => e.status === 'VALIDATED')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);
};

// Compute the Balance Générale from Journal Entries
const computeBalance = (fiscalYearId: string, entries: JournalEntry[]): { rows: BalanceRow[], totalDebit: number, totalCredit: number } => {
  const accountMap = new Map<string, BalanceRow>();
  
  // Initialize with plan
  ACCOUNTING_PLAN.forEach(acc => {
    accountMap.set(acc.code, {
      accountCode: acc.code,
      accountName: acc.name,
      class: acc.class,
      totalDebit: 0,
      totalCredit: 0,
      balance: 0,
      type: acc.type
    });
  });

  const filteredEntries = entries.filter(e => e.fiscalYearId === fiscalYearId && e.status === 'VALIDATED');
  
  filteredEntries.forEach(entry => {
    entry.lines.forEach(line => {
      let acc = accountMap.get(line.accountId);
      if (!acc) {
        // Fallback for unknown accounts
        acc = {
          accountCode: line.accountId,
          accountName: `Compte ${line.accountId}`,
          class: line.accountId.charAt(0) as AccountingClass,
          totalDebit: 0,
          totalCredit: 0,
          balance: 0,
          type: 'CHARGE'
        };
        accountMap.set(line.accountId, acc);
      }
      acc.totalDebit += line.debit;
      acc.totalCredit += line.credit;
    });
  });

  const rows = Array.from(accountMap.values()).map(row => {
    const net = row.totalDebit - row.totalCredit;
    return { ...row, balance: net };
  });

  const totalDebit = rows.reduce((s, r) => s + r.totalDebit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.totalCredit, 0);

  return { rows, totalDebit, totalCredit };
};

// --- EXPORT HELPER ---
const exportToCSV = (data: any[], filename: string) => {
  if (!data || !data.length) return;
  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(','),
    ...data.map(row => headers.map(fieldName => {
      const val = row[fieldName];
      // Escape double quotes and handle logic
      const strVal = val !== null && val !== undefined ? String(val).replace(/"/g, '""') : '';
      return `"${strVal}"`;
    }).join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// ==================================================================================
// 🛠️ MODALS (EVENT ENGINE)
// ==================================================================================

const AccountingEventModal: React.FC<{ 
  isOpen: boolean; 
  onClose: () => void; 
  onSave: (entry: JournalEntry) => void;
  currentFiscalYear: string;
}> = ({ isOpen, onClose, onSave, currentFiscalYear }) => {
  const [eventType, setEventType] = useState<AccountingEventType>(AccountingEventType.FACTURE_FOURNISSEUR);
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  
  const [selectedProvider, setSelectedProvider] = useState(PROVIDERS[0]?.id || '');
  const [selectedChargeAccount, setSelectedChargeAccount] = useState('6111');
  const [selectedCopro, setSelectedCopro] = useState(USERS.find(u => u.role === UserRole.COPROPRIETAIRE)?.id || '');

  if (!isOpen) return null;

  const handleSubmit = () => {
    let lines = [];
    let journalType = JournalType.OD;
    let label = description;

    // --- TEMPLATE LOGIC ---
    switch (eventType) {
      case AccountingEventType.FACTURE_FOURNISSEUR:
        journalType = JournalType.ACHATS;
        label = `Facture ${PROVIDERS.find(p => p.id === selectedProvider)?.name} - ${description}`;
        lines = [
          { accountId: selectedChargeAccount, debit: Number(amount), credit: 0 }, // Charge
          { accountId: '4411', debit: 0, credit: Number(amount), tierId: selectedProvider } // Fournisseur
        ];
        break;
      case AccountingEventType.APPEL_FONDS_COURANT:
        journalType = JournalType.VENTES;
        label = `Appel de fonds - ${description}`;
        lines = [
          { accountId: '3421', debit: Number(amount), credit: 0 }, // Copro (generic)
          { accountId: '7111', debit: 0, credit: Number(amount) } // Produit
        ];
        break;
      case AccountingEventType.ENCAISSEMENT:
        journalType = JournalType.BANQUE;
        const coproName = USERS.find(u => u.id === selectedCopro)?.name;
        label = `Encaissement ${coproName} - ${description}`;
        lines = [
          { accountId: '5141', debit: Number(amount), credit: 0 }, // Banque
          { accountId: '3421', debit: 0, credit: Number(amount), tierId: selectedCopro } // Copro
        ];
        break;
      case AccountingEventType.PAIEMENT_FOURNISSEUR:
        journalType = JournalType.BANQUE;
        label = `Paiement Frs - ${description}`;
        lines = [
          { accountId: '4411', debit: Number(amount), credit: 0, tierId: selectedProvider },
          { accountId: '5141', debit: 0, credit: Number(amount) }
        ];
        break;
      case AccountingEventType.VIREMENT_INTERNE:
        journalType = JournalType.BANQUE;
        label = `Virement Interne - ${description}`;
        lines = [
          { accountId: '5161', debit: Number(amount), credit: 0 }, // Caisse
          { accountId: '5141', debit: 0, credit: Number(amount) }  // Banque
        ];
        break;
      case AccountingEventType.FRAIS_BANCAIRES:
        journalType = JournalType.BANQUE;
        label = `Frais Bancaires - ${description}`;
        lines = [
          { accountId: '6147', debit: Number(amount), credit: 0 }, // Charge
          { accountId: '5141', debit: 0, credit: Number(amount) } // Banque
        ];
        break;
      case AccountingEventType.CORRECTION:
        journalType = JournalType.OD;
        label = `Correction (OD) - ${description}`;
        lines = [
           { accountId: '4411', debit: Number(amount), credit: 0 },
           { accountId: '6111', debit: 0, credit: Number(amount) }
        ];
        break;
    }

    const newEntry: JournalEntry = {
      id: `j_${Date.now()}`,
      fiscalYearId: currentFiscalYear,
      date,
      reference: `PC-${Date.now().toString().slice(-4)}`,
      label,
      journalType,
      eventType,
      lines,
      status: 'VALIDATED' as const
    };

    onSave(newEntry);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h3 className="font-bold text-lg text-gray-800">Saisir un Événement Comptable</h3>
          <button onClick={onClose}><X size={20} className="text-gray-400 hover:text-gray-600"/></button>
        </div>
        
        <div className="p-6 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Type d'opération</label>
            <select 
              className="w-full border border-gray-200 rounded-lg p-2.5 text-sm font-medium focus:ring-2 focus:ring-emerald-500 bg-white"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as AccountingEventType)}
            >
              <option value={AccountingEventType.FACTURE_FOURNISSEUR}>Facture Fournisseur (Charge)</option>
              <option value={AccountingEventType.PAIEMENT_FOURNISSEUR}>Paiement Fournisseur (Sortie)</option>
              <option value={AccountingEventType.ENCAISSEMENT}>Encaissement Copropriétaire</option>
              <option value={AccountingEventType.APPEL_FONDS_COURANT}>Appel de Fonds (Masse)</option>
              <option value={AccountingEventType.VIREMENT_INTERNE}>Virement Interne (Banque/Caisse)</option>
              <option value={AccountingEventType.FRAIS_BANCAIRES}>Frais Bancaires</option>
              <option value={AccountingEventType.CORRECTION}>Correction / OD</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div>
               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Date</label>
               <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full border border-gray-200 rounded-lg p-2 text-sm" />
             </div>
             <div>
               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Montant (MAD)</label>
               <input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} className="w-full border border-gray-200 rounded-lg p-2 text-sm font-bold" min="0" />
             </div>
          </div>

          {eventType === AccountingEventType.FACTURE_FOURNISSEUR && (
            <>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Fournisseur</label>
                <select className="w-full border border-gray-200 rounded-lg p-2 text-sm" value={selectedProvider} onChange={e => setSelectedProvider(e.target.value)}>
                   {PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Compte de Charge</label>
                <select className="w-full border border-gray-200 rounded-lg p-2 text-sm" value={selectedChargeAccount} onChange={e => setSelectedChargeAccount(e.target.value)}>
                   {ACCOUNTING_PLAN.filter(a => a.class === AccountingClass.CLASSE_6).map(a => (
                     <option key={a.code} value={a.code}>{a.code} - {a.name}</option>
                   ))}
                </select>
              </div>
            </>
          )}

          {eventType === AccountingEventType.ENCAISSEMENT && (
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Copropriétaire</label>
              <select className="w-full border border-gray-200 rounded-lg p-2 text-sm" value={selectedCopro} onChange={e => setSelectedCopro(e.target.value)}>
                 {USERS.filter(u => u.role === UserRole.COPROPRIETAIRE).map(u => (
                   <option key={u.id} value={u.id}>{u.name}</option>
                 ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Libellé / Référence</label>
            <input type="text" value={description} onChange={e => setDescription(e.target.value)} className="w-full border border-gray-200 rounded-lg p-2 text-sm" placeholder="Ex: Facture Lydec Janvier" />
          </div>
        </div>

        <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
           <button onClick={onClose} className="px-4 py-2 text-gray-600 font-medium hover:bg-gray-200 rounded-lg text-sm">Annuler</button>
           <button onClick={handleSubmit} disabled={amount <= 0} className="px-6 py-2 bg-emerald-600 text-white font-medium rounded-lg text-sm hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-2">
             <Check size={16} /> Valider l'événement
           </button>
        </div>
      </div>
    </div>
  );
};

// ==================================================================================
// 🔥 SYNDIC VIEW (FULL ERP)
// ==================================================================================

const SyndicAccounting: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'journal' | 'ledger' | 'balance' | 'bank' | 'reports'>('overview');
  const [entries, setEntries] = useState<JournalEntry[]>(JOURNAL_ENTRIES);
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>(FISCAL_YEARS);
  const [currentFiscalYear, setCurrentFiscalYear] = useState(FISCAL_YEARS.find(f => f.isCurrent)?.id || 'fy_2023');
  const [ledgerAccount, setLedgerAccount] = useState<string>('all');
  
  // Journal Filter State
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  
  // Bank State & Reconciliation
  const [bankStatementTx, setBankStatementTx] = useState<BankTransaction[]>([]);
  const [reconciliations, setReconciliations] = useState<{statementId: string, movementId: string, matchedAtISO: string}[]>([]);
  const importFileRef = useRef<HTMLInputElement>(null);
  
  // Modals
  const [showEventModal, setShowEventModal] = useState(false);
  
  const currentYearObj = fiscalYears.find(f => f.id === currentFiscalYear);
  const isYearClosed = currentYearObj?.status === 'CLOSED' || currentYearObj?.status === 'LOCKED';

  // --- PERSISTENCE & INIT FOR BANK ---
  useEffect(() => {
    // Load Statement
    const savedStatement = localStorage.getItem(`copsyndic_bank_statement_${currentFiscalYear}`);
    if (savedStatement) {
        setBankStatementTx(JSON.parse(savedStatement));
    } else {
        // Fallback: Use mock data for demo if no local storage
        if (currentFiscalYear === 'fy_2023') {
            setBankStatementTx(BANK_TRANSACTIONS);
        } else {
            setBankStatementTx([]);
        }
    }

    // Load Reconciliations
    const savedMatches = localStorage.getItem(`copsyndic_bank_matches_${currentFiscalYear}`);
    if (savedMatches) {
        setReconciliations(JSON.parse(savedMatches));
    }
  }, [currentFiscalYear]);

  // Persist on change
  useEffect(() => {
    if (bankStatementTx.length > 0) {
        localStorage.setItem(`copsyndic_bank_statement_${currentFiscalYear}`, JSON.stringify(bankStatementTx));
    }
  }, [bankStatementTx, currentFiscalYear]);

  useEffect(() => {
    localStorage.setItem(`copsyndic_bank_matches_${currentFiscalYear}`, JSON.stringify(reconciliations));
  }, [reconciliations, currentFiscalYear]);


  // --- ENGINE COMPUTATION ---
  const currentYearEntries = useMemo(() => getEntriesForFiscalYear(entries, currentFiscalYear), [currentFiscalYear, entries]);
  const balanceData = useMemo(() => computeBalance(currentFiscalYear, entries), [currentFiscalYear, entries]);
  const kpis = useMemo(() => computeKPIs(currentYearEntries), [currentYearEntries]);
  const recentEntries = useMemo(() => computeRecentValidatedEntries(currentYearEntries), [currentYearEntries]);
  const unbalancedEntriesCount = currentYearEntries.filter(e => !isEntryBalanced(e)).length;

  // --- HANDLERS ---
  const handleAddEntry = (newEntry: JournalEntry) => {
    setEntries(prev => [newEntry, ...prev]);
  };

  const handleCloseYear = () => {
    // TODO: Clôture CNC (écritures de fin d’exercice + verrouillage)
    if (!window.confirm("Êtes-vous sûr de vouloir clôturer l'exercice ?")) return;
    
    // Check pending reconciliations
    // Logic: if there are unmatched transactions in Statement
    const matchedStatementIds = new Set(reconciliations.map(r => r.statementId));
    const unMatchedTx = bankStatementTx.filter(t => !matchedStatementIds.has(t.id));
    
    if (unMatchedTx.length > 0) {
      alert("Impossible de clôturer : Rapprochement bancaire incomplet.");
      return;
    }

    const { result } = kpis;
    const closingLines = [
       { accountId: '1191', debit: 0, credit: result > 0 ? result : 0 },
       { accountId: '1199', debit: result < 0 ? Math.abs(result) : 0, credit: 0 },
       { accountId: '6999', debit: result > 0 ? result : 0, credit: result < 0 ? Math.abs(result) : 0 }
    ];

    const closingEntry: JournalEntry = {
      id: `closing_${currentFiscalYear}`,
      fiscalYearId: currentFiscalYear,
      date: currentYearObj?.endDate || '2023-12-31',
      reference: 'CLOTURE-001',
      label: 'Écriture de détermination du résultat',
      journalType: JournalType.OD,
      eventType: AccountingEventType.CLOTURE,
      lines: closingLines,
      status: 'VALIDATED' as const
    };

    setEntries(prev => [closingEntry, ...prev]);
    setFiscalYears(prev => prev.map(fy => fy.id === currentFiscalYear ? { ...fy, status: 'CLOSED' as const } : fy));
  };

  // --- REVERSE ENTRY (CONTRE-ECRITURE) ---
  const handleReverseEntry = (entry: JournalEntry) => {
    if (entry.status !== 'VALIDATED') return;
    if (!window.confirm(`Générer une contre-écriture pour annuler ${entry.reference} ?`)) return;

    const reversedLines = entry.lines.map(l => ({ ...l, debit: l.credit, credit: l.debit })); // Swap D/C
    const reversal: JournalEntry = {
      id: `rev_${entry.id}_${Date.now()}`,
      fiscalYearId: entry.fiscalYearId,
      date: new Date().toISOString().split('T')[0],
      reference: `REV-${entry.reference}`,
      label: `Annulation de ${entry.label}`,
      journalType: entry.journalType,
      eventType: AccountingEventType.CONTRE_ECRITURE,
      lines: reversedLines,
      status: 'VALIDATED' as const,
      reversedOfId: entry.id
    };

    setEntries(prev => {
      // Logic: Add Reversal AND Update Original to REVERSED
      const updatedOriginals = prev.map(e => e.id === entry.id ? { ...e, status: 'REVERSED' as const } : e);
      return [reversal, ...updatedOriginals];
    });
  };

  // --- SUB-VIEWS ---

  const BankView = () => {
    // 1. Prepare Book Movements (Comptabilité - Class 51)
    const bookMovements = useMemo(() => {
        return currentYearEntries.flatMap(entry => 
            entry.lines
            .filter(line => line.accountId.startsWith('51'))
            .map((line, idx) => ({
                id: `${entry.id}-line-${idx}`,
                entryId: entry.id,
                date: entry.date,
                label: entry.label,
                ref: entry.reference,
                debit: line.debit,
                credit: line.credit,
                amount: line.debit > 0 ? line.debit : -line.credit // + for Debit (Entrée), - for Credit (Sortie) in Account 51
            }))
        ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [currentYearEntries]);

    // 2. Matching Logic Helpers
    const isBookMatched = (movId: string) => reconciliations.some(r => r.movementId === movId);
    const isStatementMatched = (stmtId: string) => reconciliations.some(r => r.statementId === stmtId);
    const getMatchedStatement = (movId: string) => {
        const match = reconciliations.find(r => r.movementId === movId);
        return match ? bankStatementTx.find(t => t.id === match.statementId) : null;
    };
    const getMatchedBook = (stmtId: string) => {
        const match = reconciliations.find(r => r.statementId === stmtId);
        return match ? bookMovements.find(m => m.id === match.movementId) : null;
    };

    // 3. Import CSV Handler
    const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            const text = evt.target?.result as string;
            if (!text) return;

            const rows = text.split(/\r?\n/);
            const newTransactions: BankTransaction[] = [];
            
            // Simple Parser: Assume headers or skip first line if it looks like header
            // Expected cols: Date, Label, Amount (or similar)
            // We'll try to detect or just assume standard format for this patch
            
            rows.forEach((row, index) => {
                if (index === 0 && row.toLowerCase().includes('date')) return; // Skip header
                if (!row.trim()) return;

                const cols = row.split(/,|;/); // Comma or Semicolon
                if (cols.length < 3) return;

                // Attempt to parse date (assuming YYYY-MM-DD or DD/MM/YYYY)
                let dateStr = cols[0].trim();
                if (dateStr.includes('/')) {
                    const [d, m, y] = dateStr.split('/');
                    if (d && m && y) dateStr = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
                }

                // Parse Amount (handle 1 000,00 or 1000.00)
                let amountStr = cols[2] ? cols[2].replace(/\s/g, '').replace(',', '.') : '0';
                if (!amountStr || isNaN(Number(amountStr))) amountStr = cols[3] ? cols[3].replace(/\s/g, '').replace(',', '.') : '0'; // Try 4th col

                const newTx: BankTransaction = {
                    id: `stmt_${Date.now()}_${index}`,
                    date: dateStr,
                    label: cols[1]?.replace(/"/g, '') || 'Import',
                    amount: Number(amountStr),
                    reference: `IMP-${index}`,
                    status: 'TO_MATCH'
                };
                if (!isNaN(newTx.amount)) newTransactions.push(newTx);
            });

            setBankStatementTx(prev => [...prev, ...newTransactions]);
            // Clear input
            if (importFileRef.current) importFileRef.current.value = '';
        };
        reader.readAsText(file);
    };

    // 4. Auto-Match Logic
    const handleAutoMatch = () => {
        const newMatches: typeof reconciliations = [];
        const usedBookIds = new Set(reconciliations.map(r => r.movementId));
        const usedStmtIds = new Set(reconciliations.map(r => r.statementId));

        bankStatementTx.forEach(stmt => {
            if (usedStmtIds.has(stmt.id)) return;

            // Find matching book movement
            // Logic: 
            // - Statement Amount (+200) matches Book Debit (+200)
            // - Statement Amount (-100) matches Book Credit (100) => Book Amount (-100)
            // - Date within 3 days
            
            const match = bookMovements.find(book => {
                if (usedBookIds.has(book.id)) return false;
                
                // Amount check (Exact match)
                if (Math.abs(book.amount - stmt.amount) > 0.05) return false;

                // Date check
                const d1 = new Date(stmt.date).getTime();
                const d2 = new Date(book.date).getTime();
                const diffDays = Math.abs(d1 - d2) / (1000 * 3600 * 24);
                return diffDays <= 4; 
            });

            if (match) {
                newMatches.push({
                    statementId: stmt.id,
                    movementId: match.id,
                    matchedAtISO: new Date().toISOString()
                });
                usedBookIds.add(match.id);
                usedStmtIds.add(stmt.id);
            }
        });

        if (newMatches.length > 0) {
            setReconciliations(prev => [...prev, ...newMatches]);
            alert(`${newMatches.length} rapprochements automatiques effectués.`);
        } else {
            alert("Aucun nouveau rapprochement automatique trouvé.");
        }
    };

    // 5. Manual Match/Unmatch
    const handleManualMatch = (stmtId: string, bookId: string) => {
        setReconciliations(prev => [...prev, { statementId: stmtId, movementId: bookId, matchedAtISO: new Date().toISOString() }]);
    };

    const handleUnmatch = (stmtId: string) => {
        setReconciliations(prev => prev.filter(r => r.statementId !== stmtId));
    };

    const handleClearStatement = () => {
        if (window.confirm("Voulez-vous vraiment vider le relevé bancaire pour cet exercice ? Cette action est irréversible.")) {
            setBankStatementTx([]);
            setReconciliations([]); // Reset matches too
            localStorage.removeItem(`copsyndic_bank_statement_${currentFiscalYear}`);
            localStorage.removeItem(`copsyndic_bank_matches_${currentFiscalYear}`);
        }
    };

    // 6. Export CSV
    const handleExportReconciliation = () => {
        const data = [
            { section: 'RÉSUMÉ' },
            { label: 'Solde Comptable (51)', value: soldeComptable },
            { label: 'Solde Relevé', value: soldeReleve },
            { label: 'Écart', value: ecart },
            {},
            { section: 'DÉTAIL RAPPROCHEMENT' },
            { col1: 'Date', col2: 'Libellé', col3: 'Montant', col4: 'Statut', col5: 'Date Relevé', col6: 'Libellé Relevé' },
            ...bookMovements.map(m => {
                const match = getMatchedStatement(m.id);
                return {
                    col1: m.date,
                    col2: m.label,
                    col3: m.amount,
                    col4: match ? 'Rapproché' : 'À rapprocher',
                    col5: match?.date || '',
                    col6: match?.label || ''
                };
            })
        ];
        
        // Simple CSV builder
        const csvContent = data.map(row => Object.values(row).map(v => `"${v}"`).join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.setAttribute('download', `rapprochement_${currentFiscalYear}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // 7. Filtering State
    const [filterStatus, setFilterStatus] = useState<'all' | 'matched' | 'unmatched'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    const filteredBook = bookMovements.filter(m => {
        const matched = isBookMatched(m.id);
        if (filterStatus === 'matched' && !matched) return false;
        if (filterStatus === 'unmatched' && matched) return false;
        if (searchQuery && !m.label.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
    });

    const filteredStatement = bankStatementTx.filter(s => {
        const matched = isStatementMatched(s.id);
        if (filterStatus === 'matched' && !matched) return false;
        if (filterStatus === 'unmatched' && matched) return false;
        if (searchQuery && !s.label.toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
    });

    // 8. Totals
    const soldeComptable = bookMovements.reduce((acc, m) => acc + m.amount, 0);
    const soldeReleve = bankStatementTx.reduce((acc, s) => acc + s.amount, 0);
    const ecart = soldeReleve - soldeComptable;
    const unmatchedCount = bookMovements.filter(m => !isBookMatched(m.id)).length + bankStatementTx.filter(s => !isStatementMatched(s.id)).length;

    return (
        <div className="space-y-6 animate-in fade-in">
            {/* Header Summary */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <p className="text-xs font-bold text-gray-500 uppercase">Solde Comptable (51xx)</p>
                    <p className={`text-xl font-bold font-mono ${soldeComptable >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {soldeComptable.toLocaleString()} MAD
                    </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <p className="text-xs font-bold text-gray-500 uppercase">Solde Relevé Importé</p>
                    <p className={`text-xl font-bold font-mono ${soldeReleve >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {soldeReleve.toLocaleString()} MAD
                    </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <p className="text-xs font-bold text-gray-500 uppercase">Écart de Rapprochement</p>
                    <p className={`text-xl font-bold font-mono ${Math.abs(ecart) < 0.05 ? 'text-gray-400' : 'text-amber-600'}`}>
                        {ecart.toLocaleString()} MAD
                    </p>
                </div>
                <div className={`p-4 rounded-xl border shadow-sm flex flex-col justify-center items-center ${Math.abs(ecart) < 0.05 && unmatchedCount === 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100'}`}>
                    {Math.abs(ecart) < 0.05 && unmatchedCount === 0 ? (
                        <>
                            <CheckCircle className="text-emerald-500 mb-1" size={24}/>
                            <span className="font-bold text-emerald-700 text-sm">Rapprochement OK</span>
                        </>
                    ) : (
                        <>
                            <AlertTriangle className="text-amber-500 mb-1" size={24}/>
                            <span className="font-bold text-amber-700 text-sm">{unmatchedCount} éléments à vérifier</span>
                        </>
                    )}
                </div>
            </div>

            {/* Controls Bar */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 rounded-xl border border-gray-200">
                <div className="flex items-center gap-2">
                    <input 
                        type="file" 
                        accept=".csv" 
                        ref={importFileRef}
                        className="hidden" 
                        onChange={handleImportCSV} 
                    />
                    <button onClick={() => importFileRef.current?.click()} className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium hover:bg-gray-50 text-gray-700">
                        <Upload size={16}/> Importer Relevé CSV
                    </button>
                    <button onClick={handleAutoMatch} className="flex items-center gap-2 px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700">
                        <RefreshCw size={16}/> Auto-Rapprochement
                    </button>
                </div>
                
                <div className="flex items-center gap-2 w-full md:w-auto">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={14}/>
                        <input 
                            type="text" 
                            placeholder="Rechercher..." 
                            className="pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm w-40 focus:ring-emerald-500 outline-none"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <select 
                        className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white outline-none"
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value as any)}
                    >
                        <option value="all">Tous</option>
                        <option value="unmatched">À Rapprocher</option>
                        <option value="matched">Rapprochés</option>
                    </select>
                    <button onClick={handleExportReconciliation} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-600" title="Exporter CSV">
                        <Download size={16}/>
                    </button>
                    {bankStatementTx.length > 0 && (
                        <button onClick={handleClearStatement} className="p-2 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100 text-red-600" title="Vider le relevé">
                            <Trash2 size={16}/>
                        </button>
                    )}
                </div>
            </div>

            {/* Dual Table View */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* LEFT: Book Movements */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col h-[600px]">
                    <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                        <h4 className="font-bold text-gray-700">Mouvements Comptables (51xx)</h4>
                        <span className="text-xs font-mono bg-white px-2 py-1 rounded border border-gray-200">{filteredBook.length} lignes</span>
                    </div>
                    <div className="overflow-y-auto flex-1">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm">
                                <tr>
                                    <th className="px-3 py-2 text-gray-500 font-semibold">Date</th>
                                    <th className="px-3 py-2 text-gray-500 font-semibold">Libellé</th>
                                    <th className="px-3 py-2 text-gray-500 font-semibold text-right">Débit</th>
                                    <th className="px-3 py-2 text-gray-500 font-semibold text-right">Crédit</th>
                                    <th className="px-3 py-2 text-center">Etat</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredBook.map(m => {
                                    const matched = isBookMatched(m.id);
                                    return (
                                        <tr key={m.id} className={`hover:bg-gray-50 transition-colors ${matched ? 'bg-emerald-50/30' : ''}`}>
                                            <td className="px-3 py-2 whitespace-nowrap text-gray-600">{new Date(m.date).toLocaleDateString()}</td>
                                            <td className="px-3 py-2 text-gray-800 truncate max-w-[150px]" title={m.label}>{m.label}</td>
                                            <td className="px-3 py-2 text-right font-mono text-emerald-600">{m.debit > 0 ? m.debit.toLocaleString() : '-'}</td>
                                            <td className="px-3 py-2 text-right font-mono text-red-600">{m.credit > 0 ? m.credit.toLocaleString() : '-'}</td>
                                            <td className="px-3 py-2 text-center">
                                                {matched ? (
                                                    <LinkIcon size={14} className="text-emerald-500 mx-auto"/>
                                                ) : (
                                                    <span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredBook.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-gray-400">Aucune écriture</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* RIGHT: Bank Statement */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col h-[600px]">
                    <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                        <h4 className="font-bold text-gray-700">Relevé Bancaire (Import)</h4>
                        <span className="text-xs font-mono bg-white px-2 py-1 rounded border border-gray-200">{filteredStatement.length} lignes</span>
                    </div>
                    <div className="overflow-y-auto flex-1">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm">
                                <tr>
                                    <th className="px-3 py-2 text-gray-500 font-semibold">Date</th>
                                    <th className="px-3 py-2 text-gray-500 font-semibold">Libellé</th>
                                    <th className="px-3 py-2 text-gray-500 font-semibold text-right">Montant</th>
                                    <th className="px-3 py-2 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredStatement.map(s => {
                                    const matched = isStatementMatched(s.id);
                                    const matchedBook = getMatchedBook(s.id);
                                    
                                    // Find potential candidates for manual matching
                                    // Same amount, unmatched
                                    const candidates = !matched ? bookMovements.filter(b => !isBookMatched(b.id) && Math.abs(b.amount - s.amount) < 0.05) : [];

                                    return (
                                        <tr key={s.id} className={`hover:bg-gray-50 transition-colors ${matched ? 'bg-emerald-50/30' : ''}`}>
                                            <td className="px-3 py-2 whitespace-nowrap text-gray-600">{new Date(s.date).toLocaleDateString()}</td>
                                            <td className="px-3 py-2 text-gray-800 truncate max-w-[150px]" title={s.label}>{s.label}</td>
                                            <td className={`px-3 py-2 text-right font-mono font-bold ${s.amount > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                {s.amount > 0 ? '+' : ''}{s.amount.toLocaleString()}
                                            </td>
                                            <td className="px-3 py-2 text-center">
                                                {matched ? (
                                                    <div className="group relative inline-block">
                                                        <button 
                                                            onClick={() => handleUnmatch(s.id)}
                                                            className="text-emerald-600 hover:text-red-500 transition-colors"
                                                            title="Délier"
                                                        >
                                                            <Unlink size={14} />
                                                        </button>
                                                        <span className="absolute right-6 top-0 bg-gray-800 text-white text-[10px] rounded px-2 py-1 opacity-0 group-hover:opacity-100 whitespace-nowrap z-20 pointer-events-none">
                                                            Lié à: {matchedBook?.ref}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div className="relative group">
                                                        <button className="text-gray-400 hover:text-blue-600 transition-colors">
                                                            <Link2 size={14} />
                                                        </button>
                                                        {/* Simple inline dropdown for matching */}
                                                        <div className="hidden group-hover:block absolute right-0 top-full mt-1 w-64 bg-white border border-gray-200 shadow-xl rounded-lg z-20 max-h-48 overflow-y-auto p-1">
                                                            <p className="text-[10px] text-gray-400 px-2 py-1 uppercase font-bold">Suggestions ({candidates.length})</p>
                                                            {candidates.map(c => (
                                                                <button 
                                                                    key={c.id}
                                                                    onClick={() => handleManualMatch(s.id, c.id)}
                                                                    className="w-full text-left px-2 py-2 hover:bg-blue-50 text-xs flex justify-between items-center rounded"
                                                                >
                                                                    <span className="truncate max-w-[120px]">{c.label}</span>
                                                                    <span className="font-mono">{c.date}</span>
                                                                </button>
                                                            ))}
                                                            {candidates.length === 0 && (
                                                                <p className="px-2 py-2 text-xs text-gray-400 italic">Aucun montant exact trouvé.</p>
                                                            )}
                                                            <div className="border-t border-gray-100 mt-1 pt-1">
                                                                <p className="text-[10px] text-gray-400 px-2 py-1 uppercase font-bold">Autres (Tous)</p>
                                                                {bookMovements.filter(b => !isBookMatched(b.id)).slice(0, 5).map(b => (
                                                                     <button 
                                                                        key={b.id}
                                                                        onClick={() => handleManualMatch(s.id, b.id)}
                                                                        className="w-full text-left px-2 py-2 hover:bg-blue-50 text-xs flex justify-between items-center rounded"
                                                                    >
                                                                        <div className="truncate max-w-[100px]">
                                                                            <span className="block font-bold">{b.amount}</span>
                                                                            <span className="text-[10px] text-gray-500">{b.label}</span>
                                                                        </div>
                                                                        <span className="font-mono text-[10px]">{b.date}</span>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredStatement.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-gray-400 italic">Aucun relevé importé ou filtre actif.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
  };

  const ReportsView = () => {
    // =========================================================
    // 1. DATA PREPARATION (Source of Truth)
    // =========================================================
    
    // ANNEXE 3: BILAN
    // Actif: Classes 1/2/3/5 with Debit balance
    const actifRows = balanceData.rows.filter(r => r.balance > 0 && ['1','2','3','5'].includes(r.class));
    const totalActif = actifRows.reduce((acc, r) => acc + r.balance, 0);

    // Passif: Classes 1/4 with Credit balance (abs value)
    const passifRows = balanceData.rows.filter(r => r.balance < 0 && ['1','4'].includes(r.class));
    const totalPassifBeforeResult = passifRows.reduce((acc, r) => acc + Math.abs(r.balance), 0);

    // ANNEXE 4: CPC
    const chargeRows = balanceData.rows.filter(r => r.class === '6');
    const totalCharges = chargeRows.reduce((acc, r) => acc + (r.balance > 0 ? r.balance : 0), 0);

    const productRows = balanceData.rows.filter(r => r.class === '7');
    const totalProduits = productRows.reduce((acc, r) => acc + (r.balance < 0 ? Math.abs(r.balance) : 0), 0);

    const resultat = totalProduits - totalCharges;
    const isProfit = resultat >= 0;

    // Adjust Total Passif with Resultat
    const totalPassif = totalPassifBeforeResult + (isProfit ? resultat : 0);
    // If Loss (negative result), usually stays in Passif as negative Capitaux Propres or in Actif?
    // Prompt says: "Ligne Résultat... placée au PASSIF si positif, à l’ACTIF si négatif"
    const displayTotalActif = totalActif + (!isProfit ? Math.abs(resultat) : 0);

    // ANNEXE 5: BUDGET
    const budgetVote = 450000; // Mock from prompt requirement or data
    const budgetRealise = totalCharges;
    const tauxRealisation = (budgetRealise / budgetVote) * 100;

    // ANNEXE 12: SITUATION COPROPRIETAIRES
    // 342x accounts
    const coproMap = new Map<string, { id: string, name: string, appels: number, reglements: number, solde: number }>();
    
    currentYearEntries.forEach(entry => {
        entry.lines.forEach(line => {
            if (line.accountId.startsWith('342')) {
                const tierId = line.tierId || 'unknown';
                const tierName = line.tierId 
                    ? USERS.find(u => u.id === line.tierId)?.name || 'Inconnu' 
                    : (line.tier?.label || 'Copropriétaire inconnu');
                
                if (!coproMap.has(tierId)) {
                    coproMap.set(tierId, { id: tierId, name: tierName, appels: 0, reglements: 0, solde: 0 });
                }
                
                const rec = coproMap.get(tierId)!;
                // Debit = Appel, Credit = Reglement
                rec.appels += line.debit;
                rec.reglements += line.credit;
                rec.solde += (line.debit - line.credit);
            }
        });
    });
    const coproSituation = Array.from(coproMap.values());
    const totalAppels = coproSituation.reduce((sum, c) => sum + c.appels, 0);
    const totalReglements = coproSituation.reduce((sum, c) => sum + c.reglements, 0);
    const totalSoldeCopro = coproSituation.reduce((sum, c) => sum + c.solde, 0);

    // ANNEXE 6: TRAVAUX HORS BUDGET
    const travauxEntries = currentYearEntries.flatMap(e => {
        const isTravaux = e.reference.includes('TRV') || e.label.toLowerCase().includes('travaux') || 
                          e.lines.some(l => ['612','613','71'].some(prefix => l.accountId.startsWith(prefix) && l.accountId !== '7111')); // Exclude generic charge courante product
        if (isTravaux) {
            return e.lines.map(l => ({
                date: e.date, ref: e.reference, label: e.label, account: l.accountId, debit: l.debit, credit: l.credit
            }));
        }
        return [];
    });
    const totalTravaux = travauxEntries.reduce((s, t) => s + t.debit, 0);

    // ANNEXE 7: FONDS
    const fondsRows = balanceData.rows.filter(r => r.accountCode.startsWith('111'));

    // ANNEXE 8: EMPRUNTS
    const empruntRows = balanceData.rows.filter(r => r.accountCode.startsWith('16'));

    // ANNEXE 9: MATERIEL
    const materielRows = balanceData.rows.filter(r => r.accountCode.startsWith('2'));

    // AUDIT CONTROLS
    const nbEcrituresTotal = currentYearEntries.length;
    const nbEcrituresDesequilibrees = unbalancedEntriesCount;
    const balanceCheck = Math.abs(balanceData.totalDebit - balanceData.totalCredit) < 0.01;
    const bilanCheck = Math.abs(displayTotalActif - totalPassif) < 0.01;

    // --- RENDER HELPERS ---
    const SectionHeader = ({ title, exportData, filename }: { title: string, exportData?: any[], filename?: string }) => (
        <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-2">
            <h4 className="font-bold text-gray-800 text-lg">{title}</h4>
            {exportData && (
                <button 
                    onClick={() => exportToCSV(exportData, filename || 'export')}
                    className="text-xs flex items-center gap-1 text-emerald-600 hover:text-emerald-800 font-medium"
                >
                    <Download size={14}/> Exporter CSV
                </button>
            )}
        </div>
    );

    const EmptyState = () => (
        <div className="p-4 text-center text-sm text-gray-400 italic bg-gray-50 rounded-lg border border-dashed border-gray-200">
            Aucune donnée sur cet exercice
        </div>
    );

    return (
        <div className="space-y-8 animate-in fade-in pb-12">
            {/* GLOBAL HEADER */}
            <div className="flex justify-between items-center">
                <div>
                    <h3 className="text-xl font-bold text-gray-800">États de Synthèse (Loi 18-00)</h3>
                    <p className="text-sm text-gray-500">Annexes comptables conformes au Code de la Copropriété.</p>
                </div>
                <div className="flex gap-2">
                    <button className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium hover:bg-gray-50">
                        <Printer size={16} /> Imprimer Liasse
                    </button>
                    {/* // TODO: Clôture CNC (écritures de fin d’exercice + verrouillage) */}
                    <button className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700" onClick={handleCloseYear}>
                        <Lock size={16} /> Clôturer l'exercice
                    </button>
                </div>
            </div>

            {/* A) CONTRÔLES AUDIT */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <h4 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><ShieldCheck size={18} className="text-blue-600"/> Contrôles Audit</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold mb-1">Équilibre Journal</p>
                        <p className="text-lg font-bold text-gray-800">{nbEcrituresTotal} écritures</p>
                        {nbEcrituresDesequilibrees > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded mt-1">
                                <AlertCircle size={10}/> {nbEcrituresDesequilibrees} Déséquilibrées
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded mt-1">
                                <Check size={10}/> Journal OK
                            </span>
                        )}
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold mb-1">Équilibre Balance</p>
                        <div className="flex justify-between text-xs mb-1">
                            <span>D: {balanceData.totalDebit.toLocaleString()}</span>
                            <span>C: {balanceData.totalCredit.toLocaleString()}</span>
                        </div>
                        {balanceCheck ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded">
                                <Check size={10}/> Balance OK
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded">
                                <AlertOctagon size={10}/> À CORRIGER
                            </span>
                        )}
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold mb-1">Bilan (Actif/Passif)</p>
                        <div className="flex justify-between text-xs mb-1">
                            <span>A: {displayTotalActif.toLocaleString()}</span>
                            <span>P: {totalPassif.toLocaleString()}</span>
                        </div>
                        {bilanCheck ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded">
                                <Check size={10}/> Bilan OK
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded">
                                <AlertOctagon size={10}/> À CORRIGER
                            </span>
                        )}
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-xs text-gray-500 uppercase font-bold mb-1">Pièces Justificatives</p>
                        <p className="text-sm font-medium text-gray-400 italic">Non disponible</p>
                    </div>
                </div>
            </div>

            {/* B) ANNEXES PRINCIPALES */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                
                {/* ANNEXE 3: BILAN */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <SectionHeader 
                        title="Annexe 3 — Bilan" 
                        exportData={[...actifRows, ...passifRows, { accountCode: 'RES', accountName: 'RESULTAT', balance: resultat }]}
                        filename="annexe3_bilan"
                    />
                    <div className="flex gap-4 text-sm">
                        <div className="flex-1">
                            <h5 className="font-bold text-emerald-700 border-b border-emerald-100 mb-2 pb-1">ACTIF</h5>
                            <div className="space-y-1">
                                {actifRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between">
                                        <span className="text-gray-600 truncate max-w-[120px]" title={r.accountName}>{r.accountCode} {r.accountName}</span>
                                        <span className="font-mono">{r.balance.toLocaleString()}</span>
                                    </div>
                                ))}
                                {!isProfit && resultat !== 0 && (
                                    <div className="flex justify-between text-red-500 italic">
                                        <span>Résultat (Perte)</span>
                                        <span className="font-mono">{Math.abs(resultat).toLocaleString()}</span>
                                    </div>
                                )}
                            </div>
                            <div className="mt-2 pt-2 border-t-2 border-emerald-500 flex justify-between font-bold">
                                <span>TOTAL ACTIF</span>
                                <span>{displayTotalActif.toLocaleString()}</span>
                            </div>
                        </div>
                        <div className="w-px bg-gray-100"></div>
                        <div className="flex-1">
                            <h5 className="font-bold text-red-700 border-b border-red-100 mb-2 pb-1">PASSIF</h5>
                            <div className="space-y-1">
                                {passifRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between">
                                        <span className="text-gray-600 truncate max-w-[120px]" title={r.accountName}>{r.accountCode} {r.accountName}</span>
                                        <span className="font-mono">{Math.abs(r.balance).toLocaleString()}</span>
                                    </div>
                                ))}
                                {isProfit && resultat !== 0 && (
                                    <div className="flex justify-between text-emerald-600 italic">
                                        <span>Résultat (Bénéfice)</span>
                                        <span className="font-mono">{resultat.toLocaleString()}</span>
                                    </div>
                                )}
                            </div>
                            <div className="mt-2 pt-2 border-t-2 border-red-500 flex justify-between font-bold">
                                <span>TOTAL PASSIF</span>
                                <span>{totalPassif.toLocaleString()}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ANNEXE 4: CPC */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <SectionHeader 
                        title="Annexe 4 — CPC" 
                        exportData={[...chargeRows, ...productRows, { accountCode: 'RES', accountName: 'RESULTAT', balance: resultat }]}
                        filename="annexe4_cpc"
                    />
                    <div className="space-y-6">
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <h5 className="font-bold text-gray-700 text-sm">CHARGES (Classe 6)</h5>
                                <span className="font-mono font-bold text-gray-900">{totalCharges.toLocaleString()}</span>
                            </div>
                            <div className="bg-gray-50 rounded p-2 text-xs space-y-1 max-h-32 overflow-y-auto">
                                {chargeRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between">
                                        <span className="text-gray-600">{r.accountName}</span>
                                        <span className="font-mono">{r.balance.toLocaleString()}</span>
                                    </div>
                                ))}
                                {chargeRows.length === 0 && <span className="text-gray-400 italic">Aucune charge</span>}
                            </div>
                        </div>
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <h5 className="font-bold text-gray-700 text-sm">PRODUITS (Classe 7)</h5>
                                <span className="font-mono font-bold text-gray-900">{totalProduits.toLocaleString()}</span>
                            </div>
                            <div className="bg-gray-50 rounded p-2 text-xs space-y-1 max-h-32 overflow-y-auto">
                                {productRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between">
                                        <span className="text-gray-600">{r.accountName}</span>
                                        <span className="font-mono">{Math.abs(r.balance).toLocaleString()}</span>
                                    </div>
                                ))}
                                {productRows.length === 0 && <span className="text-gray-400 italic">Aucun produit</span>}
                            </div>
                        </div>
                        <div className={`p-3 rounded-lg border flex justify-between items-center ${isProfit ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-red-50 border-red-100 text-red-700'}`}>
                            <span className="font-bold text-sm">RÉSULTAT PROVISOIRE</span>
                            <span className="font-mono font-bold text-lg">{resultat.toLocaleString()} MAD</span>
                        </div>
                    </div>
                </div>

                {/* ANNEXE 5: BUDGET */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <SectionHeader title="Annexe 5 — Budget" filename="annexe5_budget" exportData={[{ budget: budgetVote, realise: budgetRealise, ecart: budgetVote - budgetRealise }]} />
                    <div className="space-y-4">
                        <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Budget Voté</span>
                            <span className="font-bold">{budgetVote.toLocaleString()} MAD</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Réalisé (Charges)</span>
                            <span className={`font-bold ${budgetRealise > budgetVote ? 'text-red-600' : 'text-emerald-600'}`}>{budgetRealise.toLocaleString()} MAD</span>
                        </div>
                        <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                            <div className={`h-full ${budgetRealise > budgetVote ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(tauxRealisation, 100)}%` }}></div>
                        </div>
                        <p className="text-xs text-right text-gray-500">Taux de réalisation : {tauxRealisation.toFixed(1)}%</p>
                    </div>
                </div>

                {/* ANNEXE 12: SITUATION COPRO */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 lg:col-span-2">
                    <SectionHeader title="Annexe 12 — Situation des Copropriétaires" filename="annexe12_coproprietaires" exportData={coproSituation} />
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 border-b border-gray-100 text-gray-500">
                                <tr>
                                    <th className="px-4 py-2 font-bold uppercase">Copropriétaire</th>
                                    <th className="px-4 py-2 font-bold uppercase text-right">Appels (Débit)</th>
                                    <th className="px-4 py-2 font-bold uppercase text-right">Règlements (Crédit)</th>
                                    <th className="px-4 py-2 font-bold uppercase text-right">Solde à ce jour</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {coproSituation.length > 0 ? coproSituation.map((c) => (
                                    <tr key={c.id} className="hover:bg-gray-50">
                                        <td className="px-4 py-2 font-medium text-gray-800">{c.name}</td>
                                        <td className="px-4 py-2 text-right font-mono text-gray-600">{c.appels !== 0 ? c.appels.toLocaleString() : '-'}</td>
                                        <td className="px-4 py-2 text-right font-mono text-gray-600">{c.reglements !== 0 ? c.reglements.toLocaleString() : '-'}</td>
                                        <td className={`px-4 py-2 text-right font-mono font-bold ${c.solde > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                                            {c.solde.toLocaleString()}
                                        </td>
                                    </tr>
                                )) : (
                                    <tr><td colSpan={4} className="p-4 text-center text-gray-400">Aucune donnée</td></tr>
                                )}
                                <tr className="bg-gray-100 font-bold border-t-2 border-gray-200">
                                    <td className="px-4 py-2">TOTAL</td>
                                    <td className="px-4 py-2 text-right font-mono">{totalAppels.toLocaleString()}</td>
                                    <td className="px-4 py-2 text-right font-mono">{totalReglements.toLocaleString()}</td>
                                    <td className="px-4 py-2 text-right font-mono">{totalSoldeCopro.toLocaleString()}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* C) ANNEXES AUDIT-READY (6/7/8/9) */}
            <div className="space-y-6">
                <h3 className="text-lg font-bold text-gray-800 mt-8 border-b border-gray-200 pb-2">Détails Audit (Annexes 6 à 9)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Annexe 6: Travaux */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <SectionHeader title="Annexe 6 — Travaux Hors Budget" filename="annexe6_travaux" exportData={travauxEntries} />
                        {travauxEntries.length > 0 ? (
                            <div className="space-y-2 text-sm">
                                {travauxEntries.map((t, idx) => (
                                    <div key={idx} className="flex justify-between border-b border-gray-50 pb-1 last:border-0">
                                        <span className="truncate max-w-[200px] text-gray-600">{t.label}</span>
                                        <span className="font-mono">{t.debit.toLocaleString()}</span>
                                    </div>
                                ))}
                                <div className="flex justify-between font-bold pt-2 border-t border-gray-100">
                                    <span>Total Travaux</span>
                                    <span>{totalTravaux.toLocaleString()}</span>
                                </div>
                            </div>
                        ) : <EmptyState />}
                    </div>

                    {/* Annexe 7: Fonds */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <SectionHeader title="Annexe 7 — Fonds (Réserve/Roulement)" filename="annexe7_fonds" exportData={fondsRows} />
                        {fondsRows.length > 0 ? (
                            <div className="space-y-2 text-sm">
                                {fondsRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between border-b border-gray-50 pb-1">
                                        <span className="text-gray-600">{r.accountName}</span>
                                        <span className="font-mono">{Math.abs(r.balance).toLocaleString()}</span>
                                    </div>
                                ))}
                            </div>
                        ) : <EmptyState />}
                    </div>

                    {/* Annexe 8: Emprunts */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <SectionHeader title="Annexe 8 — Emprunts" filename="annexe8_emprunts" exportData={empruntRows} />
                        {empruntRows.length > 0 ? (
                            <div className="space-y-2 text-sm">
                                {empruntRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between border-b border-gray-50 pb-1">
                                        <span className="text-gray-600">{r.accountName}</span>
                                        <span className="font-mono">{Math.abs(r.balance).toLocaleString()}</span>
                                    </div>
                                ))}
                            </div>
                        ) : <EmptyState />}
                    </div>

                    {/* Annexe 9: Matériel */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <SectionHeader title="Annexe 9 — Matériel & Immobilisations" filename="annexe9_materiel" exportData={materielRows} />
                        {materielRows.length > 0 ? (
                            <div className="space-y-2 text-sm">
                                {materielRows.map(r => (
                                    <div key={r.accountCode} className="flex justify-between border-b border-gray-50 pb-1">
                                        <span className="text-gray-600">{r.accountName}</span>
                                        <span className="font-mono">{r.balance.toLocaleString()}</span>
                                    </div>
                                ))}
                            </div>
                        ) : <EmptyState />}
                    </div>
                </div>
            </div>

            {/* D) ANNEXES SIMPLIFIÉES */}
            <div className="bg-gray-50 rounded-xl border border-gray-200 p-6 mt-8">
                <SectionHeader 
                    title="États Simplifiés (Annexes 10 & 11)" 
                    filename="etats_simplifies"
                    exportData={[{ actif: totalActif, passif: totalPassif, produits: totalProduits, charges: totalCharges, resultat }]} 
                />
                <p className="text-sm text-gray-500 mb-4">Format simplifié autorisé pour les copropriétés avec un budget annuel inférieur à 200 000 MAD.</p>
                <div className="grid grid-cols-2 gap-8 max-w-lg">
                    <div>
                        <p className="text-xs font-bold uppercase text-gray-400 mb-1">Résumé Bilan</p>
                        <div className="flex justify-between text-sm font-medium">
                            <span>Total Actif</span>
                            <span>{totalActif.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-sm font-medium">
                            <span>Total Passif</span>
                            <span>{totalPassif.toLocaleString()}</span>
                        </div>
                    </div>
                    <div>
                        <p className="text-xs font-bold uppercase text-gray-400 mb-1">Résumé CPC</p>
                        <div className="flex justify-between text-sm font-medium">
                            <span>Produits</span>
                            <span>{totalProduits.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-sm font-medium">
                            <span>Charges</span>
                            <span>{totalCharges.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold border-t border-gray-300 mt-1 pt-1">
                            <span>Résultat</span>
                            <span className={resultat >= 0 ? 'text-emerald-600' : 'text-red-600'}>{resultat.toLocaleString()}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
  };

  const JournalView = () => (
    <div className="space-y-4">
       <div className="flex justify-between items-center">
          <h3 className="font-bold text-gray-800">Journal des écritures</h3>
          <div className="flex items-center gap-2">
             {/* TODO: CNC validation & double-entry rules (next step) */}
             <button 
               onClick={() => setShowEventModal(true)}
               className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 flex items-center gap-2"
             >
               <Plus size={16} /> Saisir Événement
             </button>
          </div>
       </div>

       <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <table className="w-full text-left text-sm">
             <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Date</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Journal</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Réf</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Libellé</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Compte</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase text-right">Débit</th>
                   <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase text-right">Crédit</th>
                </tr>
             </thead>
             <tbody className="divide-y divide-gray-100">
                {currentYearEntries.length > 0 ? (
                  currentYearEntries.map((entry) => (
                    <React.Fragment key={entry.id}>
                      {entry.lines.map((line, idx) => {
                        // Helper to find account name (inline to avoid refactoring scope issues)
                        const accountName = ACCOUNTING_PLAN.find(a => a.code === line.accountId)?.name || 'Compte inconnu';
                        
                        return (
                          <tr key={`${entry.id}-${idx}`} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-2 text-gray-600 align-top whitespace-nowrap">
                              {idx === 0 ? new Date(entry.date).toLocaleDateString('fr-FR') : ''}
                            </td>
                            <td className="px-4 py-2 text-gray-600 align-top">
                              {idx === 0 ? entry.journalType.replace('_', ' ') : ''}
                            </td>
                            <td className="px-4 py-2 text-gray-600 align-top font-mono text-xs">
                              {idx === 0 ? entry.reference : ''}
                            </td>
                            <td className="px-4 py-2 text-gray-800 align-top">
                              {idx === 0 ? entry.label : ''}
                            </td>
                            <td className="px-4 py-2 text-gray-600 align-top font-mono text-xs">
                              {line.accountId} - {accountName}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-gray-800 align-top">
                              {line.debit > 0 ? line.debit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-gray-800 align-top">
                              {line.credit > 0 ? line.credit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-gray-400">Aucune écriture trouvée pour cet exercice.</td>
                  </tr>
                )}
             </tbody>
          </table>
       </div>
    </div>
  );

  const LedgerView = () => {
    // 1. Prepare Data
    const ledgerData = useMemo(() => {
      const grouped = new Map<string, { code: string; name: string; lines: any[] }>();

      currentYearEntries
        .filter(e => e.status === 'VALIDATED')
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()) // Sort entries by date first
        .forEach(entry => {
          entry.lines.forEach(line => {
            // Filter logic
            if (ledgerAccount !== 'all' && line.accountId !== ledgerAccount) return;

            if (!grouped.has(line.accountId)) {
              const accDef = ACCOUNTING_PLAN.find(a => a.code === line.accountId);
              grouped.set(line.accountId, {
                code: line.accountId,
                name: accDef ? accDef.name : 'Compte Inconnu',
                lines: []
              });
            }

            grouped.get(line.accountId)!.lines.push({
              date: entry.date,
              ref: entry.reference,
              label: entry.label,
              debit: line.debit,
              credit: line.credit
            });
          });
        });

      return Array.from(grouped.values()).sort((a, b) => a.code.localeCompare(b.code));
    }, [currentYearEntries, ledgerAccount]);

    return (
      <div className="space-y-6">
        {/* Controls */}
        <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
           <div className="flex items-center gap-2">
              <Filter size={18} className="text-gray-400" />
              <span className="text-sm font-bold text-gray-700">Filtrer par compte :</span>
              <select
                value={ledgerAccount}
                onChange={(e) => setLedgerAccount(e.target.value)}
                className="border border-gray-200 rounded-lg text-sm p-2 focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                <option value="all">Tous les comptes</option>
                {ACCOUNTING_PLAN.map(acc => (
                  <option key={acc.code} value={acc.code}>{acc.code} - {acc.name}</option>
                ))}
              </select>
           </div>
           <button className="flex items-center gap-2 text-gray-600 hover:text-emerald-600 text-sm font-medium">
              <Download size={16} /> Exporter Grand Livre
           </button>
        </div>

        {/* Accounts List */}
        {ledgerData.length === 0 ? (
           <div className="text-center p-12 text-gray-400">Aucune écriture validée pour cette sélection.</div>
        ) : (
           ledgerData.map(account => (
             <div key={account.code} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-6">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                   <div>
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded mr-3">{account.code}</span>
                      <span className="font-bold text-gray-800">{account.name}</span>
                   </div>
                </div>
                <table className="w-full text-left text-sm">
                   <thead className="bg-white border-b border-gray-100 text-gray-500">
                      <tr>
                         <th className="px-6 py-3 font-medium w-32">Date</th>
                         <th className="px-6 py-3 font-medium">Libellé de l'écriture</th>
                         <th className="px-6 py-3 font-medium text-right w-32">Débit</th>
                         <th className="px-6 py-3 font-medium text-right w-32">Crédit</th>
                      </tr>
                   </thead>
                   <tbody className="divide-y divide-gray-50">
                      {account.lines.map((line: any, idx: number) => (
                         <tr key={idx} className="hover:bg-gray-50">
                            <td className="px-6 py-3 text-gray-600">{new Date(line.date).toLocaleDateString()}</td>
                            <td className="px-6 py-3 text-gray-800">{line.label}</td>
                            <td className="px-6 py-3 text-right font-mono text-gray-600">
                               {line.debit > 0 ? line.debit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                            </td>
                            <td className="px-6 py-3 text-right font-mono text-gray-600">
                               {line.credit > 0 ? line.credit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                            </td>
                         </tr>
                      ))}
                   </tbody>
                </table>
             </div>
           ))
        )}
      </div>
    );
  };

  const BalanceView = () => {
    const rows = balanceData.rows.filter(r => r.totalDebit > 0 || r.totalCredit > 0)
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    const totalSoldeDebiteur = rows.reduce((acc, r) => acc + (r.balance > 0 ? r.balance : 0), 0);
    const totalSoldeCrediteur = rows.reduce((acc, r) => acc + (r.balance < 0 ? Math.abs(r.balance) : 0), 0);

    return (
      <div className="space-y-6">
         <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
            <h3 className="font-bold text-gray-800">Balance Générale</h3>
            <button className="flex items-center gap-2 text-gray-600 hover:text-emerald-600 text-sm font-medium">
               <Download size={16} /> Exporter
            </button>
         </div>

         <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-left text-sm">
               <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase w-24">Compte</th>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase">Intitulé du compte</th>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase text-right w-32">Mvt Débit</th>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase text-right w-32">Mvt Crédit</th>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase text-right w-32 bg-gray-50">Solde Débiteur</th>
                     <th className="px-6 py-3 font-bold text-gray-500 uppercase text-right w-32 bg-gray-50">Solde Créditeur</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-gray-100">
                  {rows.length > 0 ? rows.map(row => (
                     <tr key={row.accountCode} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-3 font-mono font-bold text-emerald-700">{row.accountCode}</td>
                        <td className="px-6 py-3 text-gray-800">{row.accountName}</td>
                        <td className="px-6 py-3 text-right font-mono text-gray-600">
                           {row.totalDebit > 0 ? row.totalDebit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>
                        <td className="px-6 py-3 text-right font-mono text-gray-600">
                           {row.totalCredit > 0 ? row.totalCredit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>
                        <td className="px-6 py-3 text-right font-mono font-bold text-gray-800 bg-gray-50/30 border-l border-gray-100">
                           {row.balance > 0 ? row.balance.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>
                        <td className="px-6 py-3 text-right font-mono font-bold text-gray-800 bg-gray-50/30">
                           {row.balance < 0 ? Math.abs(row.balance).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>
                     </tr>
                  )) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-gray-400">Aucune donnée comptable pour cet exercice.</td>
                    </tr>
                  )}
                  
                  {/* TOTALS ROW */}
                  <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                     <td className="px-6 py-4" colSpan={2}>TOTAUX GÉNÉRAUX</td>
                     <td className="px-6 py-4 text-right font-mono text-emerald-700">
                        {balanceData.totalDebit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                     </td>
                     <td className="px-6 py-4 text-right font-mono text-emerald-700">
                        {balanceData.totalCredit.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                     </td>
                     <td className="px-6 py-4 text-right font-mono text-gray-900 border-l border-gray-200">
                        {totalSoldeDebiteur.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                     </td>
                     <td className="px-6 py-4 text-right font-mono text-gray-900">
                        {totalSoldeCrediteur.toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                     </td>
                  </tr>
               </tbody>
            </table>
         </div>
      </div>
    );
  };

  const OverviewView = () => (
    <div className="space-y-6 animate-in fade-in">
       {/* 1. KPIs Cards */}
       <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
             <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600"><Wallet size={20}/></div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Trésorerie (Actif)</p>
             </div>
             <h3 className="text-2xl font-bold text-gray-800">{kpis.treasury.toLocaleString()} MAD</h3>
             <p className="text-xs text-gray-400 mt-1">Banque & Caisse (Classe 5)</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
             <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-50 rounded-lg text-blue-600"><UsersIcon size={20}/></div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Créances Copropriétaires</p>
             </div>
             <h3 className="text-2xl font-bold text-blue-600">{kpis.receivables.toLocaleString()} MAD</h3>
             <p className="text-xs text-gray-400 mt-1">Impayés sur charges (342x)</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
             <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-red-50 rounded-lg text-red-600"><TrendingDown size={20}/></div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Dettes Fournisseurs</p>
             </div>
             <h3 className="text-2xl font-bold text-red-600">{kpis.payables.toLocaleString()} MAD</h3>
             <p className="text-xs text-gray-400 mt-1">Factures à régler (441x)</p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
             <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-purple-50 rounded-lg text-purple-600"><BarChart3 size={20}/></div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Résultat Provisoire</p>
             </div>
             <h3 className={`text-2xl font-bold ${kpis.result >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{kpis.result.toLocaleString()} MAD</h3>
             <p className="text-xs text-gray-400 mt-1">Produits (Cl 7) - Charges (Cl 6)</p>
          </div>
       </div>

       {/* 2. Controls Section */}
       <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
          <h3 className="font-bold text-gray-800 mb-4">Contrôles comptables</h3>
          <div className="space-y-2 text-sm text-gray-600">
             <p>Écritures déséquilibrées: {unbalancedEntriesCount}</p>
             <p>Nombre total d'écritures: {currentYearEntries.length}</p>
          </div>
       </div>

       {/* 3. Recent Entries Table */}
       <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <h3 className="font-bold text-gray-800 mb-4">Dernières écritures validées</h3>
          <table className="w-full text-left text-sm">
             <thead className="bg-gray-50">
                <tr>
                   <th className="p-2">Date</th>
                   <th className="p-2">Réf</th>
                   <th className="p-2">Libellé</th>
                   <th className="p-2 text-right">Montant</th>
                </tr>
             </thead>
             <tbody>
                {recentEntries.length > 0 ? recentEntries.map(e => (
                   <tr key={e.id} className="border-b border-gray-50 last:border-0">
                      <td className="p-2">{e.date}</td>
                      <td className="p-2">{e.reference}</td>
                      <td className="p-2">{e.label}</td>
                      <td className="p-2 text-right">{Math.max(...e.lines.map(l => l.debit)).toLocaleString()}</td>
                   </tr>
                )) : (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-gray-400">Aucune écriture pour l'exercice sélectionné.</td>
                  </tr>
                )}
             </tbody>
          </table>
       </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <AccountingEventModal isOpen={showEventModal} onClose={() => setShowEventModal(false)} onSave={handleAddEntry} currentFiscalYear={currentFiscalYear} />

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Comptabilité & Finance</h2>
          <p className="text-gray-500 text-sm">Gestion conforme Loi 18-00 & Plan Comptable CNC</p>
        </div>
        <div className="flex items-center gap-2">
           <select value={currentFiscalYear} onChange={(e) => setCurrentFiscalYear(e.target.value)} className="bg-white border border-gray-300 text-gray-700 text-sm rounded-lg focus:ring-emerald-500 focus:border-emerald-500 block p-2.5">
              {fiscalYears.map(f => (
                 <option key={f.id} value={f.id}>{f.name} {f.status === 'OPEN' ? '(En cours)' : `(${f.status})`}</option>
              ))}
           </select>
        </div>
      </div>

      <div className="border-b border-gray-200 overflow-x-auto">
        <nav className="-mb-px flex gap-6">
          {[{ id: 'overview', label: 'Vue d\'ensemble' }, { id: 'journal', label: 'Journal' }, { id: 'ledger', label: 'Grand Livre' }, { id: 'balance', label: 'Balance' }, { id: 'bank', label: 'Banque' }, { id: 'reports', label: 'États de Synthèse' }].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} className={`pb-4 px-2 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${activeTab === tab.id ? 'border-emerald-500 text-emerald-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>{tab.label}</button>
          ))}
        </nav>
      </div>

      <div className="min-h-[400px]">
         {activeTab === 'overview' && <OverviewView />}
         {activeTab === 'journal' && <JournalView />}
         {activeTab === 'ledger' && <LedgerView />}
         {activeTab === 'balance' && <BalanceView />}
         {activeTab === 'bank' && <BankView />}
         {activeTab === 'reports' && <ReportsView />}
      </div>
    </div>
  );
};

// ==================================================================================
// 🔒 COPROPRIETAIRE VIEW
// ==================================================================================

const CoproAccounting: React.FC<{ user: User }> = ({ user }) => {
  const balance = getUserBalance(user.id);
  return (
    <div className="space-y-8 max-w-4xl mx-auto animate-in slide-in-from-bottom-4">
       <div className="flex items-center gap-4 mb-4">
          <div className="p-3 bg-emerald-100 text-emerald-600 rounded-full"><BookOpen size={28} /></div>
          <div><h2 className="text-2xl font-bold text-gray-800">Ma Situation Financière</h2><p className="text-gray-500 text-sm">Annexe 12 - Relevé individuel.</p></div>
       </div>
       <div className={`p-8 rounded-2xl text-white shadow-lg flex items-center justify-between ${balance > 0 ? 'bg-gradient-to-r from-red-500 to-orange-600' : 'bg-gradient-to-r from-emerald-500 to-teal-600'}`}>
          <div><p className="text-emerald-100 text-sm font-medium uppercase tracking-wider mb-1">Solde à ce jour</p><h3 className="text-5xl font-bold tracking-tight">{balance.toLocaleString()} MAD</h3><p className="mt-2 flex items-center gap-2 text-sm opacity-90">{balance > 0 ? <AlertCircle size={16}/> : <CheckSquare size={16}/>}{balance > 0 ? 'Montant à régler rapidement' : 'Vous êtes à jour'}</p></div>
          {balance > 0 && <button className="bg-white text-red-600 px-6 py-3 rounded-xl font-bold shadow-md hover:bg-gray-50 transition">Payer maintenant</button>}
       </div>
       <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center"><h3 className="font-bold text-gray-800">Historique</h3><button className="flex items-center gap-2 text-sm font-medium text-emerald-600 hover:text-emerald-700"><Download size={16} /> Télécharger Relevé PDF</button></div>
          <div className="p-8 text-center text-gray-500">Détails des opérations disponibles pour le syndic.</div>
       </div>
    </div>
  );
};

export const Accounting: React.FC<AccountingProps> = ({ user }) => {
  return user.role === UserRole.SYNDIC ? <SyndicAccounting /> : <CoproAccounting user={user} />;
};
