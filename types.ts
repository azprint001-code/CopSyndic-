
export enum AccountingEventType {
  APPEL_FONDS_COURANT = 'APPEL_FONDS_COURANT',
  APPEL_FONDS_TRAVAUX = 'APPEL_FONDS_TRAVAUX',
  ENCAISSEMENT = 'ENCAISSEMENT',
  FACTURE_FOURNISSEUR = 'FACTURE_FOURNISSEUR',
  PAIEMENT_FOURNISSEUR = 'PAIEMENT_FOURNISSEUR',
  VIREMENT_INTERNE = 'VIREMENT_INTERNE',
  FRAIS_BANCAIRES = 'FRAIS_BANCAIRES',
  DOTATION_FDS_RESERVE = 'DOTATION_FDS_RESERVE',
  ACQUISITION_MATERIEL = 'ACQUISITION_MATERIEL',
  EMPRUNT = 'EMPRUNT',
  CORRECTION = 'CORRECTION',
  CLOTURE = 'CLOTURE',
  CONTRE_ECRITURE = 'CONTRE_ECRITURE',
  RAN = 'RAN',
  REGULARISATION = 'REGULARISATION',
  PAIEMENT_COPRO = 'PAIEMENT_COPRO'
}

export interface FiscalYear {
  id: string;
  name: string; 
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'CLOSED' | 'LOCKED';
  isCurrent: boolean;
}

export enum AccountingClass {
  CLASSE_1 = '1', 
  CLASSE_2 = '2', 
  CLASSE_3 = '3', 
  CLASSE_4 = '4', 
  CLASSE_5 = '5', 
  CLASSE_6 = '6', 
  CLASSE_7 = '7', 
}

export interface AccountingAccount {
  code: string; 
  name: string; 
  class: AccountingClass;
  type: 'ACTIF' | 'PASSIF' | 'CHARGE' | 'PRODUIT';
  balance?: number; 
}

export interface BankTransaction {
  id: string;
  date: string;
  label: string;
  amount: number; 
  reference: string;
  status: 'TO_MATCH' | 'MATCHED' | 'IGNORED';
  linkedEntryId?: string;
}

export interface JournalEntryLine {
  accountId: string; 
  debit: number;
  credit: number;
  tierId?: string; // Legacy
  tier?: { type: 'COPRO' | 'SUPPLIER', id: string, label?: string };
}

export enum JournalType {
  ACHATS = 'ACHATS',
  VENTES = 'VENTES',
  BANQUE = 'BANQUE',
  CAISSE = 'CAISSE',
  OD = 'OD',
  A_NOUVEAU = 'A_NOUVEAU'
}

export interface JournalEntry {
  id: string;
  fiscalYearId: string;
  date: string;
  reference: string; 
  label: string; 
  journalType: JournalType; 
  eventType?: AccountingEventType;
  lines: JournalEntryLine[];
  status: 'DRAFT' | 'VALIDATED' | 'REVERSED';
  linkedDocumentUrl?: string;
  pieceId?: string;
  bankReconciled?: boolean;
  reversedOfId?: string; 
}

export enum UserRole {
  SYNDIC = 'SYNDIC',
  COPROPRIETAIRE = 'COPROPRIETAIRE'
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  phone?: string;
  lotIds?: string[];
  isOccupant?: boolean;
}

export interface NavItem {
  label: string;
  icon: any;
  path: string;
  roles: UserRole[];
}

export enum PaymentStatus {
  PAID = 'PAID',
  PENDING = 'PENDING',
  LATE = 'LATE'
}

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  WAITING_PROVIDER = 'WAITING_PROVIDER',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED'
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  dateCreated: string;
  authorId: string;
  authorName: string;
  isPublic: boolean;
}

export enum AGStatus {
  DRAFT = 'DRAFT',
  PLANNED = 'PLANNED',
  CONVENED = 'CONVENED',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CLOSED = 'CLOSED'
}

export enum AGType {
  ORDINARY = 'ORDINARY',
  EXTRAORDINARY = 'EXTRAORDINARY'
}

export enum VoteStatus {
  PENDING = 'PENDING',
  ADOPTED = 'ADOPTED',
  REJECTED = 'REJECTED'
}

export enum PresenceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  REPRESENTED = 'REPRESENTED'
}

export interface Resolution {
  id: string;
  title: string;
  description: string;
  type: string;
  status: VoteStatus;
  votesFor?: number;
  tantiemesFor?: number;
  votesAgainst?: number;
  tantiemesAgainst?: number;
  votesAbstain?: number;
  tantiemesAbstain?: number;
}

export interface AGParticipant {
  id: string;
  userId: string;
  totalTantiemes: number;
  status: PresenceStatus;
  proxyName?: string;
}

export interface AGEvent {
  id: string;
  title: string;
  date: string;
  location: string;
  description: string;
  type: AGType;
  status: AGStatus;
  resolutions: Resolution[];
  participants: AGParticipant[];
  minutesUrl?: string;
}

export interface Lot {
  id: string;
  numero: string;
  type: string;
  buildingId: string;
  etage: number;
  surface: number;
  tantiemesGeneraux: number;
  tantiemesAscenseur?: number;
  tantiemesChauffage?: number;
  ownerId?: string;
}

export interface Building {
  id: string;
  name: string;
}

export interface BalanceRow {
  accountCode: string;
  accountName: string;
  class: AccountingClass;
  totalDebit: number;
  totalCredit: number;
  balance: number;
  type: 'ACTIF' | 'PASSIF' | 'CHARGE' | 'PRODUIT';
}

export enum DocumentType {
  PV_AG = 'PV_AG',
  CONVOCATION_AG = 'CONVOCATION_AG',
  ANNEXE_AG = 'ANNEXE_AG',
  BUDGET = 'BUDGET',
  RELEVE_COMPTABLE = 'RELEVE_COMPTABLE',
  FACTURE_PRESTATAIRE = 'FACTURE_PRESTATAIRE',
  ETAT_IMPAYES = 'ETAT_IMPAYES',
  REGLEMENT_COPROPRIETE = 'REGLEMENT_COPROPRIETE',
  CONTRAT_PRESTATAIRE = 'CONTRAT_PRESTATAIRE',
  DOCUMENT_JURIDIQUE = 'DOCUMENT_JURIDIQUE',
  RAPPORT_TECHNIQUE = 'RAPPORT_TECHNIQUE',
  DEVIS = 'DEVIS',
  NOTE_OFFICIELLE = 'NOTE_OFFICIELLE',
  REGLEMENT_INTERIEUR = 'REGLEMENT_INTERIEUR'
}

export interface Document {
  id: string;
  title: string;
  description: string;
  type: DocumentType;
  dateUpload: string;
  dateDocument?: string;
  size: string;
  url: string;
  isVisibleToOwners: boolean;
  ownerId?: string;
  coproprieteId?: string;
}

export enum MessageType {
  MESSAGE_PRIVE = 'MESSAGE_PRIVE',
  ANNONCE = 'ANNONCE',
  MESSAGE_CIBLE = 'MESSAGE_CIBLE',
  SYSTEME = 'SYSTEME'
}

export interface Message {
  id: string;
  type: MessageType;
  senderUserId: string;
  receiverUserId?: string;
  targetBuildingId?: string;
  title?: string;
  content: string;
  dateSent: string;
  readBy?: string[];
}

export interface CommunicationTemplate {
  id: string;
  title: string;
  subject: string;
  content: string;
  variables: string[];
}

export enum EventCategory {
  AG = 'AG',
  TRAVAUX = 'TRAVAUX',
  INTERVENTION = 'INTERVENTION',
  PAIEMENT = 'PAIEMENT',
  URGENCE = 'URGENCE'
}

export enum EventImportance {
  NORMAL = 'NORMAL',
  IMPORTANT = 'IMPORTANT',
  URGENT = 'URGENT'
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate?: string;
  category: EventCategory;
  level: EventImportance;
  isVisibleToOwners: boolean;
  linkType?: 'AG' | 'TICKET' | 'INTERVENTION' | 'FINANCE' | 'DOC';
  linkId?: string;
  relatedLotIds?: string[];
}

export interface Provider {
  id: string;
  name: string;
  serviceType: string;
  status: 'Actif' | 'Inactif';
  phone: string;
  email: string;
  address?: string;
  rating: number;
  interventionsCount: number;
}

export interface Contract {
  id: string;
  providerId: string;
  description: string;
  amount: number;
  startDate: string;
  endDate: string;
  status: 'ACTIF' | 'EXPIRÉ' | 'RÉSILIÉ';
}

export enum InterventionStatus {
  PLANNED = 'PLANNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export interface Intervention {
  id: string;
  ticketId: string;
  providerId: string;
  description: string;
  datePlanned: string;
  costEstimated: number;
  status: InterventionStatus;
}

export interface CoproSettings {
  language: string;
  fiscalYearStart: string;
  fiscalYearEnd: string;
  penaltyRate: number;
}

export interface SyndicProfile {
  companyName: string;
  email: string;
  phone: string;
  address: string;
  rib: string;
  logoUrl: string;
}

export interface DocumentTemplate {
  id: string;
  type: string;
  title: string;
  content: string;
  variables: string[];
}

export interface SecurityLog {
  id: string;
  date: string;
  device: string;
  ip: string;
}
