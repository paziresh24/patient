import { JointIcon, ChatCircleTextIcon, GenderBigenderIcon, HeadCircuitIcon, StomachIcon, VirusIcon, type OutlineGlyph } from './specialtyExtraIcons';
import {
  Accessibility,
  Activity,
  Apple,
  Baby,
  BedDouble,
  Brain,
  Bug,
  Dna,
  Droplet,
  Droplets,
  Ear,
  Eye,
  Flower2,
  Hand,
  HandHeart,
  HeartPulse,
  Leaf,
  Microscope,
  Pill,
  Ribbon,
  ScanLine,
  Scissors,
  ShieldAlert,
  Siren,
  Smile,
  Sparkles,
  Stethoscope,
  User,
  Wind,
} from 'lucide-react';

/**
 * One outline glyph per specialty for the top chip (same lucide family and weight as the other filter icons, so the chosen specialty
 * does not turn into a coloured picture). The specialty list itself keeps the curated pictures.
 */
const SPECIALTY_GLYPH: Record<string, OutlineGlyph> = {
  orthopedics: JointIcon,
  'obstetrics-gynecology': Flower2,
  ophthalmology: Eye,
  gastroenterology: StomachIcon,
  urology: Droplet,
  endocrinology: Activity,
  cardiovascular: HeartPulse,
  internal: Stethoscope,
  'dental-oral': Smile,
  dermatology: Hand,
  surgery: Scissors,
  pediatrics: Baby,
  psychiatry: HeadCircuitIcon,
  pulmonology: Wind,
  otorhinolaryngology: Ear,
  'anesthesia-and-intensive-care': BedDouble,
  oncology: Ribbon,
  'laboratory-and-imaging': Microscope,
  'general-practitioner': User,
  nutrition: Apple,
  psychology: ChatCircleTextIcon,
  genetics: Dna,
  'emergency-medicine': Siren,
  'palliative-care': HandHeart,
  infectious: Bug,
  neurology: Brain,
  'traditional-medicine': Leaf,
  rehabilitation: Accessibility,
  'corona-virus': VirusIcon,
  pharmacology: Pill,
  'sexual-health': GenderBigenderIcon,
  beauty: Sparkles,
  allergies: ShieldAlert,
  diabetes: Droplets,
  imaging: ScanLine,
};

/** `/s/<city>/<specialty>/…` → that specialty's outline glyph (undefined for anything else → the standard «تخصص» glyph). */
export const getSpecialtyGlyph = (url?: string): OutlineGlyph | undefined => {
  const parts = url?.split(/[?#]/)[0].split('/').filter(Boolean);
  const slug = parts?.[2];
  return parts?.[0] === 's' && slug ? SPECIALTY_GLYPH[slug] : undefined;
};
