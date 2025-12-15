
import { 
  JournalEntry, JournalType, AccountingEventType, FiscalYear, AccountingAccount, AccountingClass, 
  BankTransaction, User, UserRole, Building, Lot, Ticket, TicketStatus, TicketPriority,
  AGEvent, AGType, AGStatus, VoteStatus, PresenceStatus, Document, DocumentType,
  Provider, Contract, Message, MessageType, CommunicationTemplate, CalendarEvent, EventCategory, EventImportance,
  Intervention, InterventionStatus, PaymentStatus, SyndicProfile, CoproSettings, DocumentTemplate, SecurityLog
} from '../types';

export const USERS: User[] = [
  { 
    id: 'u1', name: 'Syndic Manager', email: 'syndic@copsyndic.ma', role: UserRole.SYNDIC, 
    avatarUrl: 'https://ui-avatars.com/api/?name=Syndic+Manager&background=10b981&color=fff', phone: '0600000000' 
  },
  { 
    id: 'u2', name: 'Karim Alami', email: 'karim@test.com', role: UserRole.COPROPRIETAIRE, 
    avatarUrl: 'https://ui-avatars.com/api/?name=Karim+Alami&background=random', phone: '0611111111', 
    lotIds: ['l1', 'l5'], isOccupant: true 
  },
  { 
    id: 'u3', name: 'Sarah Bennani', email: 'sarah@test.com', role: UserRole.COPROPRIETAIRE, 
    avatarUrl: 'https://ui-avatars.com/api/?name=Sarah+Bennani&background=random', phone: '0622222222', 
    lotIds: ['l2'], isOccupant: false 
  },
  { 
    id: 'u4', name: 'Tech Maroc', email: 'contact@techmaroc.ma', role: UserRole.COPROPRIETAIRE, 
    avatarUrl: 'https://ui-avatars.com/api/?name=Tech+Maroc&background=random', phone: '0522333333', 
    lotIds: ['l10'], isOccupant: true 
  }
];

export const PROVIDERS: Provider[] = [
  { 
    id: 'p1', name: 'Atlas Sécurité', serviceType: 'Gardiennage', status: 'Actif', 
    phone: '0522000000', email: 'contact@atlas-secu.ma', address: 'Casablanca', 
    rating: 4.5, interventionsCount: 12 
  },
  { 
    id: 'p2', name: 'Plomberie Express', serviceType: 'Plomberie', status: 'Actif', 
    phone: '0661000000', email: 'sos@plombier.ma', address: 'Casablanca', 
    rating: 4.8, interventionsCount: 5 
  },
  {
    id: 'p_lydec', name: 'Lydec', serviceType: 'Eau & Électricité', status: 'Actif',
    phone: '0522000000', email: 'contact@lydec.ma', address: 'Casablanca',
    rating: 3.0, interventionsCount: 0
  }
];

// --- JOURNAL ENTRIES (LIVRE JOURNAL) - DOUBLE ENTRY ---
export const JOURNAL_ENTRIES: JournalEntry[] = [
  // RANOUVEAU
  { 
    id: 'j1', fiscalYearId: 'fy_2023', date: '2023-01-01', reference: 'RAN-001', label: 'Report à nouveau', status: 'VALIDATED', journalType: JournalType.A_NOUVEAU, eventType: AccountingEventType.RAN,
    lines: [
      { accountId: '5141', debit: 45000, credit: 0 }, // Banque
      { accountId: '1111', debit: 0, credit: 45000 }  // Fonds Roulement
    ]
  },
  // APPEL DE FONDS T1 (Engagement) - Split by users for Annexe 12
  {
    id: 'j2', fiscalYearId: 'fy_2023', date: '2023-01-05', reference: 'AF-T1-2023', label: 'Appel de fonds T1 2023', status: 'VALIDATED', journalType: JournalType.VENTES, eventType: AccountingEventType.APPEL_FONDS_COURANT,
    lines: [
      { accountId: '3421', debit: 20000, credit: 0, tierId: 'u2' }, // Karim
      { accountId: '3421', debit: 15000, credit: 0, tierId: 'u3' }, // Sarah
      { accountId: '3421', debit: 5425, credit: 0, tierId: 'u4' },  // Tech Maroc
      { accountId: '7111', debit: 0, credit: 40425 }  // Produit Global
    ]
  },
  // PAIEMENT CHARGES (M. Alami)
  {
    id: 'j3', fiscalYearId: 'fy_2023', date: '2023-01-10', reference: 'VIR-001', label: 'Virement M. Alami T1', status: 'VALIDATED', journalType: JournalType.BANQUE, eventType: AccountingEventType.ENCAISSEMENT,
    lines: [
      { accountId: '5141', debit: 20000, credit: 0 }, // Banque +
      { accountId: '3421', debit: 0, credit: 20000, tierId: 'u2' }  // Créance Copro -
    ],
    bankReconciled: true
  },
  // APPEL DE FONDS TRAVAUX (Roof Repair) - Annexe 6
  {
    id: 'j_travaux_1', fiscalYearId: 'fy_2023', date: '2023-06-15', reference: 'AF-TRV-01', label: 'Appel Travaux Étanchéité', status: 'VALIDATED', journalType: JournalType.VENTES, eventType: AccountingEventType.APPEL_FONDS_TRAVAUX,
    lines: [
      { accountId: '3423', debit: 10000, credit: 0, tierId: 'u2' }, 
      { accountId: '3423', debit: 8000, credit: 0, tierId: 'u3' },
      { accountId: '7112', debit: 0, credit: 18000 }
    ]
  },
  // PAIEMENT TRAVAUX (M. Alami)
  {
    id: 'j_travaux_pay_1', fiscalYearId: 'fy_2023', date: '2023-06-20', reference: 'VIR-TRV-01', label: 'Paiement Travaux Alami', status: 'VALIDATED', journalType: JournalType.BANQUE, eventType: AccountingEventType.ENCAISSEMENT,
    lines: [
      { accountId: '5141', debit: 10000, credit: 0 }, 
      { accountId: '3423', debit: 0, credit: 10000, tierId: 'u2' }
    ],
    bankReconciled: true
  },
  // FACTURE LYDEC
  {
    id: 'j4', fiscalYearId: 'fy_2023', date: '2023-01-25', reference: 'FAC-EAU-01', label: 'Facture Lydec Janvier', status: 'VALIDATED', journalType: JournalType.ACHATS, eventType: AccountingEventType.FACTURE_FOURNISSEUR, linkedDocumentUrl: '#',
    lines: [
      { accountId: '6141', debit: 1250, credit: 0 }, // Charge
      { accountId: '4411', debit: 0, credit: 1250, tierId: 'p_lydec' }  // Dette Fournisseur
    ]
  },
  // PAIEMENT LYDEC
  {
    id: 'j5', fiscalYearId: 'fy_2023', date: '2023-01-28', reference: 'CHQ-882', label: 'Paiement Lydec Janvier', status: 'VALIDATED', journalType: JournalType.BANQUE, eventType: AccountingEventType.PAIEMENT_FOURNISSEUR,
    lines: [
      { accountId: '4411', debit: 1250, credit: 0, tierId: 'p_lydec' }, // Dette Fournisseur -
      { accountId: '5141', debit: 0, credit: 1250 }  // Banque -
    ],
    bankReconciled: false
  },
  // DOTATION FONDS DE RESERVE - Annexe 7
  {
    id: 'j_res_1', fiscalYearId: 'fy_2023', date: '2023-12-31', reference: 'OD-RES-01', label: 'Dotation Fonds Réserve 5%', status: 'VALIDATED', journalType: JournalType.OD, eventType: AccountingEventType.DOTATION_FDS_RESERVE,
    lines: [
      { accountId: '3421', debit: 2000, credit: 0, tierId: 'u2' }, // Assuming it's called from owners
      { accountId: '1112', debit: 0, credit: 2000 } // Passif Reserve
    ]
  },
  // FACTURE GARDIENNAGE
  {
    id: 'j6', fiscalYearId: 'fy_2023', date: '2023-01-31', reference: 'FAC-GARD-01', label: 'Atlas Sécurité Janvier', status: 'VALIDATED', journalType: JournalType.ACHATS, eventType: AccountingEventType.FACTURE_FOURNISSEUR,
    lines: [
      { accountId: '6161', debit: 7000, credit: 0 }, // Charge
      { accountId: '4411', debit: 0, credit: 7000, tierId: 'p1' }  // Dette
    ]
  },
  // PAIEMENT GARDIENNAGE
  {
    id: 'j7', fiscalYearId: 'fy_2023', date: '2023-02-05', reference: 'VIR-002', label: 'Paiement Atlas Sécurité Janvier', status: 'VALIDATED', journalType: JournalType.BANQUE, eventType: AccountingEventType.PAIEMENT_FOURNISSEUR,
    lines: [
      { accountId: '4411', debit: 7000, credit: 0, tierId: 'p1' },
      { accountId: '5141', debit: 0, credit: 7000 }
    ],
    bankReconciled: true
  },
  // ACQUISITION MATERIEL - Annexe 9
  {
    id: 'j_mat_1', fiscalYearId: 'fy_2023', date: '2023-03-10', reference: 'FAC-MAT-01', label: 'Achat Ordinateur Bureau Syndic', status: 'VALIDATED', journalType: JournalType.ACHATS, eventType: AccountingEventType.ACQUISITION_MATERIEL,
    lines: [
      { accountId: '2340', debit: 8500, credit: 0 },
      { accountId: '5141', debit: 0, credit: 8500 }
    ]
  },
  // FRAIS BANCAIRES
  {
    id: 'j_frais_1', fiscalYearId: 'fy_2023', date: '2023-02-28', reference: 'F-BK-02', label: 'Frais tenue de compte Février', status: 'VALIDATED', journalType: JournalType.BANQUE, eventType: AccountingEventType.FRAIS_BANCAIRES,
    lines: [
      { accountId: '6147', debit: 55, credit: 0 },
      { accountId: '5141', debit: 0, credit: 55 }
    ]
  },
  // FACTURE NON PAYÉE (POUR DETTE FOURNISSEUR)
  {
    id: 'j_dette_1', fiscalYearId: 'fy_2023', date: '2023-12-15', reference: 'FAC-EAU-12', label: 'Facture Lydec Décembre', status: 'VALIDATED', journalType: JournalType.ACHATS, eventType: AccountingEventType.FACTURE_FOURNISSEUR,
    lines: [
      { accountId: '6141', debit: 1450, credit: 0 },
      { accountId: '4411', debit: 0, credit: 1450, tierId: 'p_lydec' }
    ]
  }
];

export const FISCAL_YEARS: FiscalYear[] = [
  { id: 'fy_2023', name: 'Exercice 2023', startDate: '2023-01-01', endDate: '2023-12-31', status: 'OPEN', isCurrent: true },
  { id: 'fy_2022', name: 'Exercice 2022', startDate: '2022-01-01', endDate: '2022-12-31', status: 'CLOSED', isCurrent: false }
];

export const ACCOUNTING_PLAN: AccountingAccount[] = [
  { code: '1111', name: 'Fonds de roulement', class: AccountingClass.CLASSE_1, type: 'PASSIF' },
  { code: '1112', name: 'Fonds de réserve', class: AccountingClass.CLASSE_1, type: 'PASSIF' },
  { code: '2340', name: 'Matériel de bureau', class: AccountingClass.CLASSE_2, type: 'ACTIF' },
  { code: '3421', name: 'Copropriétaires - Charges courantes', class: AccountingClass.CLASSE_3, type: 'ACTIF' },
  { code: '3423', name: 'Copropriétaires - Travaux', class: AccountingClass.CLASSE_3, type: 'ACTIF' },
  { code: '4411', name: 'Fournisseurs', class: AccountingClass.CLASSE_4, type: 'PASSIF' },
  { code: '5141', name: 'Banque', class: AccountingClass.CLASSE_5, type: 'ACTIF' },
  { code: '5161', name: 'Caisse', class: AccountingClass.CLASSE_5, type: 'ACTIF' },
  { code: '6111', name: 'Achats consommables', class: AccountingClass.CLASSE_6, type: 'CHARGE' },
  { code: '6141', name: 'Eau et Électricité', class: AccountingClass.CLASSE_6, type: 'CHARGE' },
  { code: '6147', name: 'Services bancaires', class: AccountingClass.CLASSE_6, type: 'CHARGE' },
  { code: '6161', name: 'Gardiennage', class: AccountingClass.CLASSE_6, type: 'CHARGE' },
  { code: '7111', name: 'Produits sur charges courantes', class: AccountingClass.CLASSE_7, type: 'PRODUIT' },
  { code: '7112', name: 'Produits sur travaux', class: AccountingClass.CLASSE_7, type: 'PRODUIT' },
];

export const BANK_TRANSACTIONS: BankTransaction[] = [
  { id: 'bt1', date: '2023-01-10', label: 'Virement Recu Karim Alami', amount: 20000, reference: 'VIR-001', status: 'MATCHED', linkedEntryId: 'j3' },
  { id: 'bt2', date: '2023-01-28', label: 'Cheque 882 Lydec', amount: -1250, reference: 'CHQ-882', status: 'TO_MATCH' }
];

export const FINANCE_RECORDS = [
  { id: 'fr1', status: PaymentStatus.PAID },
  { id: 'fr2', status: PaymentStatus.PENDING },
  { id: 'fr3', status: PaymentStatus.LATE }
];

export const TICKETS: Ticket[] = [
  { 
    id: 't1', title: 'Fuite d\'eau Hall B', description: 'Fuite importante au niveau du plafond du hall.', 
    category: 'Plomberie', priority: TicketPriority.HIGH, status: TicketStatus.IN_PROGRESS, 
    dateCreated: '2023-11-15', authorId: 'u2', authorName: 'Karim Alami', isPublic: true 
  },
  { 
    id: 't2', title: 'Lampe grillée Escalier', description: '3ème étage, ampoule à changer.', 
    category: 'Électricité', priority: TicketPriority.LOW, status: TicketStatus.OPEN, 
    dateCreated: '2023-11-20', authorId: 'u3', authorName: 'Sarah Bennani', isPublic: true 
  }
];

export const INTERVENTIONS: Intervention[] = [
  { 
    id: 'i1', ticketId: 't1', providerId: 'p2', description: 'Réparation fuite Hall B', 
    datePlanned: '2023-11-18', costEstimated: 1500, status: InterventionStatus.PLANNED 
  }
];

export const AG_EVENTS: AGEvent[] = [
  {
    id: 'ag1', title: 'Assemblée Générale Ordinaire 2023', date: '2023-03-15T10:00:00', location: 'Salle de réunion, 1er étage',
    description: 'Validation des comptes 2022 et budget 2024.', type: AGType.ORDINARY, status: AGStatus.COMPLETED,
    resolutions: [
      { id: 'r1', title: 'Approbation des comptes 2022', description: '...', type: 'Majorité simple', status: VoteStatus.ADOPTED, votesFor: 800, tantiemesFor: 800, votesAgainst: 0, tantiemesAgainst: 0, votesAbstain: 200, tantiemesAbstain: 200 }
    ],
    participants: [
      { id: 'p1', userId: 'u2', totalTantiemes: 450, status: PresenceStatus.PRESENT },
      { id: 'p2', userId: 'u3', totalTantiemes: 300, status: PresenceStatus.REPRESENTED, proxyName: 'Karim Alami' }
    ],
    minutesUrl: 'doc_ag_2023_pv'
  },
  {
    id: 'ag2', title: 'AG Extraordinaire - Ravalement', date: '2024-06-10T14:00:00', location: 'Hall Principal',
    description: 'Vote des travaux de façade.', type: AGType.EXTRAORDINARY, status: AGStatus.PLANNED,
    resolutions: [], participants: []
  }
];

export const DOCUMENTS: Document[] = [
  { 
    id: 'd1', title: 'PV AG 2023', description: 'Procès verbal signé', type: DocumentType.PV_AG, 
    dateUpload: '2023-03-20', size: '2.4 MB', url: '#', isVisibleToOwners: true, coproprieteId: 'copro_1' 
  },
  { 
    id: 'd2', title: 'Contrat Assurance', description: 'AXA 2023-2024', type: DocumentType.DOCUMENT_JURIDIQUE, 
    dateUpload: '2023-01-15', size: '1.1 MB', url: '#', isVisibleToOwners: true, coproprieteId: 'copro_1' 
  },
  {
    id: 'd3', title: 'Facture Lydec Janvier', description: 'Eau/Elec', type: DocumentType.FACTURE_PRESTATAIRE,
    dateUpload: '2023-02-01', size: '0.5 MB', url: '#', isVisibleToOwners: false, coproprieteId: 'copro_1'
  }
];

export const BUILDINGS: Building[] = [
  { id: 'b_A', name: 'Bâtiment A' },
  { id: 'b_B', name: 'Bâtiment B' }
];

export const LOTS: Lot[] = [
  { id: 'l1', numero: 'A1', type: 'Appartement', buildingId: 'b_A', etage: 1, surface: 80, tantiemesGeneraux: 45, ownerId: 'u2' },
  { id: 'l2', numero: 'A2', type: 'Appartement', buildingId: 'b_A', etage: 1, surface: 75, tantiemesGeneraux: 42, ownerId: 'u3' },
  { id: 'l5', numero: 'PK1', type: 'Parking', buildingId: 'b_A', etage: -1, surface: 12, tantiemesGeneraux: 5, ownerId: 'u2' },
  { id: 'l10', numero: 'B1', type: 'Commerce', buildingId: 'b_B', etage: 0, surface: 120, tantiemesGeneraux: 80, ownerId: 'u4' }
];

export const COPROPRIETE = {
  id: 'copro_1',
  name: 'Résidence Les Palmiers',
  address: '123 Bd Anfa',
  city: 'Casablanca',
  bankAccount: 'MA64 007 780 0003024000000015',
  totalLots: 42,
  budgetAnnuel: 450000,
  constructionYear: 2015,
  services: ['Gardiennage', 'Jardinage', 'Ascenseur']
};

export const TECHNICAL_INFOS = [
  { id: 'ti1', category: 'Ascenseur', description: 'Otis Gen2', status: 'Bon', lastMaintenance: '2023-11-01' },
  { id: 'ti2', category: 'Incendie', description: 'Extincteurs Hall', status: 'Moyen', lastMaintenance: '2023-06-01' }
];

export const MESSAGES: Message[] = [
  { 
    id: 'm1', type: MessageType.ANNONCE, senderUserId: 'u1', title: 'Coupure d\'eau', 
    content: 'Une coupure d\'eau est prévue le 20/12 pour travaux.', dateSent: '2023-12-15T10:00:00' 
  },
  {
    id: 'm2', type: MessageType.MESSAGE_PRIVE, senderUserId: 'u2', receiverUserId: 'u1',
    content: 'Bonjour, j\'ai une question sur mon dernier appel de fonds.', dateSent: '2023-11-10T09:30:00'
  }
];

export const COMMUNICATION_TEMPLATES: CommunicationTemplate[] = [
  { id: 'tpl1', title: 'Appel de fonds', subject: 'Votre appel de fonds du trimestre', content: 'Bonjour {{nom}}, voici votre appel de fonds...', variables: ['nom', 'montant'] }
];

export const CALENDAR_EVENTS: CalendarEvent[] = [
  { 
    id: 'ev1', title: 'AG Ordinaire', startDate: '2023-03-15T10:00:00', category: EventCategory.AG, 
    level: EventImportance.IMPORTANT, isVisibleToOwners: true, linkType: 'AG' 
  },
  {
    id: 'ev2', title: 'Maintenance Ascenseur', startDate: '2023-12-05T09:00:00', category: EventCategory.INTERVENTION,
    level: EventImportance.NORMAL, isVisibleToOwners: true
  }
];

export const SYNDIC_PROFILE: SyndicProfile = {
  companyName: 'Syndic Pro Maroc',
  email: 'contact@syndicpro.ma',
  phone: '0522999999',
  address: '45 Rue Zerktouni, Casa',
  rib: '00787654321',
  logoUrl: 'https://via.placeholder.com/150'
};

export const COPRO_SETTINGS: CoproSettings = {
  language: 'FR',
  fiscalYearStart: '01-01',
  fiscalYearEnd: '12-31',
  penaltyRate: 5
};

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  { id: 'dt1', type: 'Convocation', title: 'Convocation AG Standard', content: '...', variables: ['date', 'lieu'] }
];

export const SECURITY_LOGS: SecurityLog[] = [
  { id: 'sl1', date: '2023-11-25 10:00', device: 'Chrome / Windows', ip: '105.154.22.10' }
];

export const CONTRACTS: Contract[] = [
  { id: 'c1', providerId: 'p1', description: 'Contrat Gardiennage 2023', amount: 84000, startDate: '2023-01-01', endDate: '2023-12-31', status: 'ACTIF' }
];

export const BUDGET_LINES_FULL = []; 
export const CALLS_FOR_FUNDS = [];

// Helper functions
export const getFinancialSummary = () => {
  return {
    totalIncome: 150000,
    totalExpense: 85000,
    balance: 65000,
    totalPending: 25000
  };
};

export const getUserBalance = (userId: string) => {
  return 1500; // Mock balance
};
